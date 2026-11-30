import { Injectable, Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import * as http from 'node:http';
import * as https from 'node:https';
import type { IncomingHttpHeaders, OutgoingHttpHeaders } from 'node:http';

const USER_SERVICE_ROUTES = new Set([
  'users',
  'auth',
  'profile',
  'roles',
  'permissions',
  'partners',
  'mail',
]);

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
  }

  handle = (
    incoming: Request,
    outgoing: Response,
    next: NextFunction,
  ): void => {
    const requestUrl = new URL(incoming.url ?? '/', 'http://gateway.local');
    const serviceName = requestUrl.pathname.split('/')[1];

    if (!serviceName || !USER_SERVICE_ROUTES.has(serviceName)) {
      next();
      return;
    }

    const targetUrl = new URL(
      `${requestUrl.pathname}${requestUrl.search}`,
      this.usersServiceUrl,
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
