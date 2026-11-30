import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile, Paths } from 'expo-file-system';
import { readAsStringAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { apiClient } from '../../core/api/api-client';
import {
  ArquivoExameSelecionado,
  EnviarResultadoExamePayload,
  ExamePedido
} from './exames.models';

export const MAX_EXAM_FILE_SIZE_BYTES = 5 * 1024 * 1024;

export class ExameArquivoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExameArquivoError';
  }
}

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg'
};

export function inferMimeTypeFromFileName(nome: string): string {
  return MIME_BY_EXTENSION[nome.trim().toLowerCase().split('.').pop() ?? ''] ?? '';
}

export function validarArquivoExame(arquivo: {
  nome: string;
  tipo?: string | null;
  tamanhoBytes?: number | null;
}): string | null {
  const tipoEsperado = inferMimeTypeFromFileName(arquivo.nome);
  if (!tipoEsperado || (arquivo.tipo && arquivo.tipo.toLowerCase() !== tipoEsperado)) {
    return 'Formato inválido. Selecione PDF, PNG ou JPEG.';
  }
  if (
    arquivo.tamanhoBytes != null &&
    (arquivo.tamanhoBytes <= 0 || arquivo.tamanhoBytes > MAX_EXAM_FILE_SIZE_BYTES)
  ) {
    return 'Envie um arquivo não vazio de até 5 MiB.';
  }
  return null;
}

export function prepararArquivoWeb(file: File): ArquivoExameSelecionado {
  return {
    nome: file.name,
    tipo: file.type || inferMimeTypeFromFileName(file.name),
    tamanhoBytes: file.size,
    file
  };
}

export async function selecionarArquivoDispositivo(): Promise<ArquivoExameSelecionado | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.pdf,.png,.jpg,.jpeg';
      input.style.display = 'none';
      document.body.appendChild(input);
      input.onchange = () => {
        const file = input.files?.[0];
        input.remove();
        resolve(file ? prepararArquivoWeb(file) : null);
      };
      input.oncancel = () => {
        input.remove();
        resolve(null);
      };
      input.click();
    });
  }

  let result: DocumentPicker.DocumentPickerResult;
  try {
    result = await DocumentPicker.getDocumentAsync({
      type: Object.values(MIME_BY_EXTENSION),
      // No Expo Go (Android), copyToCacheDirectory=true copia para context.cacheDir do host
      // (fora de ExperienceData), que o ScopedFilePermissionService bloqueia na leitura.
      // Com copyToCacheDirectory=false no Android, recebemos a URI content:// original do SAF,
      // que tem permissão READ concedida ao seletor.
      copyToCacheDirectory: Platform.OS !== 'android',
      multiple: false
    });
  } catch {
    throw new ExameArquivoError('Não foi possível abrir o seletor de arquivos do dispositivo.');
  }
  const asset = result.assets?.[0];
  return result.canceled || !asset
    ? null
    : {
        nome: asset.name,
        tipo: asset.mimeType || inferMimeTypeFromFileName(asset.name),
        tamanhoBytes: asset.size,
        uri: asset.uri
      };
}

interface PaginaExames {
  itens: ExamePedido[];
  totalPaginas: number;
}

export async function listarMeusExames(): Promise<ExamePedido[]> {
  const itens: ExamePedido[] = [];
  let pagina = 0;
  let totalPaginas = 1;
  while (pagina < totalPaginas) {
    const resposta = await apiClient.get<PaginaExames>(
      `/usuarios/me/exames?pagina=${pagina}`
    );
    itens.push(...resposta.itens);
    totalPaginas = resposta.totalPaginas;
    pagina += 1;
  }
  return itens;
}

const BASE64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodificarBase64(base64: string): Uint8Array {
  const limpo = base64.replace(/[\r\n\s]/g, '');
  if (!limpo) return new Uint8Array(0);
  const padding = limpo.endsWith('==') ? 2 : limpo.endsWith('=') ? 1 : 0;
  const tamanho = Math.floor((limpo.length * 3) / 4) - padding;
  const saida = new Uint8Array(Math.max(0, tamanho));
  let indiceSaida = 0;

  for (let i = 0; i < limpo.length; i += 4) {
    const c0 = BASE64_ALPHABET.indexOf(limpo[i] ?? 'A');
    const c1 = BASE64_ALPHABET.indexOf(limpo[i + 1] ?? 'A');
    const c2 = limpo[i + 2] === '=' ? 0 : BASE64_ALPHABET.indexOf(limpo[i + 2] ?? 'A');
    const c3 = limpo[i + 3] === '=' ? 0 : BASE64_ALPHABET.indexOf(limpo[i + 3] ?? 'A');
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) {
      throw new Error('Conteúdo base64 inválido');
    }
    const bloco = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    if (indiceSaida < saida.length) saida[indiceSaida++] = (bloco >> 16) & 0xff;
    if (indiceSaida < saida.length) saida[indiceSaida++] = (bloco >> 8) & 0xff;
    if (indiceSaida < saida.length) saida[indiceSaida++] = bloco & 0xff;
  }
  return saida;
}

function urisArquivoNativo(uri: string): string[] {
  const candidatos = new Set<string>();
  const adicionarVariantes = (valor: string) => {
    if (!valor) return;
    candidatos.add(valor);
    try {
      candidatos.add(decodeURI(valor));
    } catch {
      // Mantém apenas candidatos válidos
    }
    try {
      candidatos.add(decodeURIComponent(valor));
    } catch {
      // Mantém apenas candidatos válidos
    }
  };

  if (uri.startsWith('content://')) {
    candidatos.add(uri);
    return Array.from(candidatos);
  }

  adicionarVariantes(uri);

  // No Expo Go (Android), DocumentPicker.getDocumentAsync copia para context.cacheDir do host
  // (/data/user/0/host.exp.exponent/cache/DocumentPicker/...), enquanto o ExpoFileSystem aplica
  // isolamento por projeto em Paths.cache (cache/ExperienceData/.../DocumentPicker/...).
  const marcadorPicker = '/DocumentPicker/';
  const indicePicker = uri.lastIndexOf(marcadorPicker);
  if (indicePicker >= 0) {
    const sufixoArquivo = uri.slice(indicePicker + marcadorPicker.length);
    try {
      const cacheUri = Paths?.cache?.uri;
      if (typeof cacheUri === 'string' && cacheUri.length > 0) {
        const baseCache = cacheUri.endsWith('/') ? cacheUri : `${cacheUri}/`;
        adicionarVariantes(`${baseCache}DocumentPicker/${sufixoArquivo}`);
      }
    } catch {
      // Paths.cache pode não estar disponível em ambientes de teste
    }
  }

  return Array.from(candidatos);
}

async function lerBytesArquivoNativo(uri: string): Promise<Uint8Array> {
  const falhas: string[] = [];
  for (const candidato of urisArquivoNativo(uri)) {
    let arquivo: ExpoFile | null = null;
    try {
      arquivo = new ExpoFile(candidato);
      if (typeof arquivo.size === 'number' && arquivo.size > MAX_EXAM_FILE_SIZE_BYTES) {
        throw new ExameArquivoError('Envie um arquivo não vazio de até 5 MiB.');
      }
    } catch (failure) {
      if (failure instanceof ExameArquivoError) throw failure;
      falhas.push(`new ExpoFile(${candidato}): ${failure instanceof Error ? failure.message : String(failure)}`);
      arquivo = null;
    }

    if (arquivo) {
      try {
        const bytes = await arquivo.bytes();
        if (bytes instanceof Uint8Array) return bytes;
      } catch (failure) {
        if (failure instanceof ExameArquivoError) throw failure;
        falhas.push(`ExpoFile.bytes(${candidato}): ${failure instanceof Error ? failure.message : String(failure)}`);
      }

      try {
        if (typeof arquivo.base64 === 'function') {
          const b64 = await arquivo.base64();
          if (typeof b64 === 'string') return decodificarBase64(b64);
        }
      } catch (failure) {
        if (failure instanceof ExameArquivoError) throw failure;
        falhas.push(`ExpoFile.base64(${candidato}): ${failure instanceof Error ? failure.message : String(failure)}`);
      }
    }

    try {
      const b64 = await readAsStringAsync(candidato, { encoding: 'base64' });
      if (typeof b64 === 'string') return decodificarBase64(b64);
    } catch (failure) {
      if (failure instanceof ExameArquivoError) throw failure;
      falhas.push(`readAsStringAsync(${candidato}): ${failure instanceof Error ? failure.message : String(failure)}`);
    }

    // Fallback via XMLHttpRequest local (usa o networking nativo do React Native sem passar pelo ScopedFilePermissionService do Expo Go)
    if (typeof XMLHttpRequest === 'function') {
      try {
        const bytesXhr = await new Promise<Uint8Array>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.onload = () => {
            if (xhr.response instanceof ArrayBuffer) {
              resolve(new Uint8Array(xhr.response));
            } else {
              reject(new Error('Resposta XHR não é ArrayBuffer'));
            }
          };
          xhr.onerror = () => reject(new Error('Falha ao ler URI local via XHR'));
          xhr.responseType = 'arraybuffer';
          xhr.open('GET', candidato, true);
          xhr.send(null);
        });
        if (bytesXhr.byteLength > 0) return bytesXhr;
      } catch (failure) {
        falhas.push(`xhr(${candidato}): ${failure instanceof Error ? failure.message : String(failure)}`);
      }
    }
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__ && falhas.length > 0) {
    console.warn('[Exames] Falha ao ler arquivo nativo:', { uri, falhas });
  }

  throw new ExameArquivoError(
    'Não foi possível ler o arquivo selecionado. Selecione novamente e tente enviar.'
  );
}

async function prepararArquivoNativoMultipart(
  uri: string,
  nome: string,
  tipo: string
): Promise<ExpoFile> {
  const bytes = await lerBytesArquivoNativo(uri);
  const erro = validarArquivoExame({ nome, tipo, tamanhoBytes: bytes.byteLength });
  if (erro) throw new ExameArquivoError(erro);

  const copiarBuffer = (): ArrayBuffer => {
    const copia = new Uint8Array(bytes.byteLength);
    copia.set(bytes);
    return copia.buffer;
  };

  // Cria uma instância derivada de ExpoFile.prototype sem chamar new ExpoFile(uri) (que pode falhar se a URI tiver codificação %2540 do Expo Go)
  // e sem sobrescrever propriedades C++ não-configuráveis (como type/size) na instância nativa JSI.
  const base = Object.create(ExpoFile.prototype);

  return Object.defineProperties(base, {
    uri: { value: uri, enumerable: true, configurable: true },
    name: { value: nome, enumerable: true, configurable: true },
    type: { value: tipo, enumerable: true, configurable: true },
    size: { value: bytes.byteLength, enumerable: true, configurable: true },
    bytes: {
      value: async () => new Uint8Array(copiarBuffer()),
      enumerable: true,
      configurable: true
    },
    arrayBuffer: {
      value: async () => copiarBuffer(),
      enumerable: true,
      configurable: true
    }
  }) as ExpoFile;
}

export async function enviarResultadoExame(
  exameId: number,
  payload: EnviarResultadoExamePayload
): Promise<ExamePedido> {
  if (!Number.isInteger(exameId) || exameId <= 0) {
    throw new ExameArquivoError('O pedido de exame informado é inválido.');
  }
  const nome = payload.arquivo.nome?.trim() ?? '';
  const tipo = (payload.arquivo.tipo || inferMimeTypeFromFileName(nome)).toLowerCase();
  const erro = validarArquivoExame({
    ...payload.arquivo,
    nome,
    tipo
  });
  if (erro) throw new ExameArquivoError(erro);

  let form: FormData;
  try {
    form = new FormData();
    if (Platform.OS === 'web') {
      const file = payload.arquivo.file;
      if (!file) throw new ExameArquivoError('Selecione novamente o arquivo para envio.');
      const erroWeb = validarArquivoExame({ nome, tipo, tamanhoBytes: file.size });
      if (erroWeb) throw new ExameArquivoError(erroWeb);
      form.append('arquivo', file.type ? file : new File([file], nome, { type: tipo }), nome);
    } else {
      const uri = payload.arquivo.uri;
      if (!uri) throw new ExameArquivoError('Selecione novamente o arquivo para envio.');
      const arquivo = await prepararArquivoNativoMultipart(uri, nome, tipo);
      form.append('arquivo', arquivo);
    }
  } catch (failure) {
    if (failure instanceof ExameArquivoError) throw failure;
    throw new ExameArquivoError('Não foi possível preparar o arquivo selecionado. Tente selecionar novamente.');
  }
  return apiClient.postForm<ExamePedido>(
    `/usuarios/me/exames/${exameId}/arquivo?versao=${payload.versao}`,
    form
  );
}

export function removerResultadoExame(exameId: number, versao: number): Promise<ExamePedido> {
  return apiClient.delete<ExamePedido>(
    `/usuarios/me/exames/${exameId}/arquivo?versao=${versao}`
  );
}

export function baixarResultadoExame(exameId: number): Promise<Blob> {
  return apiClient.getBlob(`/usuarios/me/exames/${exameId}/arquivo`);
}
