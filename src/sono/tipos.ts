export type OrigemSono = "manual" | "health_connect" | "healthkit";

export type NivelRecuperacao = "otimo" | "atencao" | "baixo";

export interface RegistroSono {
  /** YYYY-MM-DD da manhã em que acordou (dia de referência da noite). */
  data_noite: string;
  minutos_dormidos: number;
  qualidade: 1 | 2 | 3 | 4 | 5 | null;
  origem: OrigemSono;
  dispositivo: string | null;
  passos_dia: number | null;
  atualizado_em: string;
}

export interface ResumoSono {
  noites: number;
  media_minutos: number | null;
  media_passos: number | null;
  meta_minutos: number;
  noites_na_meta: number;
  nivel: NivelRecuperacao | null;
}

export interface EstadoHealthConnect {
  suportado: boolean;
  disponivel: boolean;
  precisaInstalar: boolean;
  conectado: boolean;
  motivo?: string;
}

export interface ItemSyncHealthConnect {
  data_noite: string;
  minutos_dormidos: number;
  origem: "health_connect";
  dispositivo: string | null;
  passos_dia: number | null;
}
