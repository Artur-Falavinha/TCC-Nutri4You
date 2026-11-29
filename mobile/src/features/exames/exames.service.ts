import * as DocumentPicker from 'expo-document-picker';
import { File as ExpoFile } from 'expo-file-system';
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
      copyToCacheDirectory: true,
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

function urisArquivoNativo(uri: string): string[] {
  try {
    return uri.includes('%25') ? [uri, decodeURI(uri)] : [uri];
  } catch {
    return [uri];
  }
}

async function prepararArquivoNativoMultipart(
  uri: string,
  nome: string,
  tipo: string
): Promise<ExpoFile> {
  for (const candidato of urisArquivoNativo(uri)) {
    try {
      const arquivo = new ExpoFile(candidato);
      if (arquivo.size > MAX_EXAM_FILE_SIZE_BYTES) {
        throw new ExameArquivoError('Envie um arquivo não vazio de até 5 MiB.');
      }
      const bytes = await arquivo.bytes();
      const erro = validarArquivoExame({ nome, tipo, tamanhoBytes: bytes.byteLength });
      if (erro) throw new ExameArquivoError(erro);

      // O seletor usa um nome temporário no cache. O fetch do Expo lê bytes() ao montar o multipart.
      return Object.defineProperties(arquivo, {
        name: { value: nome },
        type: { value: tipo },
        bytes: { value: async () => bytes }
      });
    } catch (failure) {
      if (failure instanceof ExameArquivoError) throw failure;
    }
  }

  throw new ExameArquivoError(
    'Não foi possível ler o arquivo selecionado. Selecione novamente e tente enviar.'
  );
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
