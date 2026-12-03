import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { ApiResponse } from '../models/api-response.model';

/**
 * Cliente de API genérico usado por todos os serviços de feature.
 * Centraliza a URL base (por ambiente) para que nenhuma feature precise
 * conhecer o host/porta do backend.
 *
 * Extrai os dados do envelope padrão nas respostas JSON e permite baixar arquivos.
 * Os interceptors em core/interceptors cuidam do token JWT e da normalização de erros.
 */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiBaseUrl;

  get<T>(
    path: string,
    options?: {
      params?: Record<string, string | number | boolean>;
      headers?: Record<string, string>;
    }
  ): Observable<T> {
    return this.http
      .get<ApiResponse<T>>(this.buildUrl(path), {
        params: this.buildParams(options?.params),
        headers: options?.headers
      })
      .pipe(map((response) => response?.data as T));
  }

  getBlob(path: string): Observable<Blob | null> {
    return this.http.get(this.buildUrl(path), { responseType: 'blob' });
  }

  post<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .post<ApiResponse<T>>(this.buildUrl(path), body)
      .pipe(map((response) => response?.data as T));
  }

  put<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .put<ApiResponse<T>>(this.buildUrl(path), body)
      .pipe(map((response) => response?.data as T));
  }

  patch<T>(path: string, body: unknown): Observable<T> {
    return this.http
      .patch<ApiResponse<T>>(this.buildUrl(path), body)
      .pipe(map((response) => response?.data as T));
  }

  delete<T>(path: string): Observable<T> {
    return this.http
      .delete<ApiResponse<T>>(this.buildUrl(path))
      .pipe(map((response) => response?.data as T));
  }

  private buildUrl(path: string): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return `${this.baseUrl}${normalizedPath}`;
  }

  private buildParams(params?: Record<string, string | number | boolean>): HttpParams {
    let httpParams = new HttpParams();
    if (!params) {
      return httpParams;
    }
    for (const [key, value] of Object.entries(params)) {
      httpParams = httpParams.set(key, String(value));
    }
    return httpParams;
  }
}
