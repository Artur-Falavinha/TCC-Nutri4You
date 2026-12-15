export interface PacienteResumo {
  id: number;
  nome: string;
}

export interface PacienteLista extends PacienteResumo {
  email: string;
  dataNascimento?: string;
  sexo?: string;
  telefone?: string;
  relacaoAtiva?: boolean;
}

export interface Paciente extends PacienteLista {
  cpf?: string;
}
