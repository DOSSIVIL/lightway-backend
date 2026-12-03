import { Injectable, Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import * as http from 'node:http';
import * as https from 'node:https';
import type { IncomingHttpHeaders, OutgoingHttpHeaders } from 'node:http';

const USER_SERVICE_ROUTES = new Set([
  'users',
  'profile',
  'roles',
  'permissions',
  'partners',
  'mail',
]);

const AUTH_SERVICE_ROUTES = new Set(['auth', 'oauth2']);

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
]);

@Injectable()
export class GatewayProxyService {
  private readonly logger = new Logger(GatewayProxyService.name);
  private readonly usersServiceUrl: URL;
  private readonly authenticationServiceUrl: URL;

  constructor() {
    this.usersServiceUrl = new URL(
      process.env.USERS_SERVICE_URL ?? 'http://localhost:3001',
    );

    if (
      this.usersServiceUrl.protocol !== 'http:' &&
      this.usersServiceUrl.protocol !== 'https:'
    ) {
      throw new Error('USERS_SERVICE_URL must use HTTP or HTTPS');
    }

    this.authenticationServiceUrl = new URL(
      process.env.AUTH_SERVICE_URL ?? 'http://localhost:8081/api',
    );
    if (
      this.authenticationServiceUrl.protocol !== 'http:' &&
      this.authenticationServiceUrl.protocol !== 'https:'
    ) {
      throw new Error('AUTH_SERVICE_URL must use HTTP or HTTPS');
    }
  }

  handle = (
    incoming: Request,
    outgoing: Response,
    next: NextFunction,
  ): void => {
    const requestUrl = new URL(incoming.url ?? '/', 'http://gateway.local');
    const serviceName = requestUrl.pathname.split('/')[1];

    if (!serviceName) {
      next();
      return;
    }

    const serviceUrl = AUTH_SERVICE_ROUTES.has(serviceName)
      ? this.authenticationServiceUrl
      : USER_SERVICE_ROUTES.has(serviceName)
        ? this.usersServiceUrl
        : null;
    if (!serviceUrl) {
      next();
      return;
    }

    const servicePrefix = serviceUrl.pathname.replace(/\/+$/, '');
    const targetUrl = new URL(
      `${servicePrefix}${requestUrl.pathname}${requestUrl.search}`,
      serviceUrl.origin,
    );
    const transport = targetUrl.protocol === 'https:' ? https : http;
    const upstreamRequest = transport.request(targetUrl, {
      method: incoming.method,
      headers: this.filterHopByHopHeaders(incoming.headers),
    });

    upstreamRequest.once('response', (upstreamResponse) => {
      upstreamResponse.once('error', (error: Error) => {
        this.fail(outgoing, error);
      });

      outgoing.writeHead(
        upstreamResponse.statusCode ?? 502,
        this.filterHopByHopHeaders(upstreamResponse.headers),
      );
      upstreamResponse.pipe(outgoing);
    });

    upstreamRequest.once('error', (error: Error) => {
      this.fail(outgoing, error);
    });

    incoming.pipe(upstreamRequest);
  };

  private filterHopByHopHeaders(
    headers: IncomingHttpHeaders,
  ): OutgoingHttpHeaders {
    const filteredHeaders: OutgoingHttpHeaders = {};

    for (const [name, value] of Object.entries(headers)) {
      if (!HOP_BY_HOP_HEADERS.has(name) && value !== undefined) {
        filteredHeaders[name] = value;
      }
    }

    return filteredHeaders;
  }

  private fail(response: Response, error: Error): void {
    this.logger.error('Users service proxy request failed', error.stack);

    if (response.headersSent) {
      response.destroy(error);
      return;
    }

    response.status(502).json({
      statusCode: 502,
      error: 'Bad Gateway',
      message: 'Users service is unavailable',
    });
  }
}
