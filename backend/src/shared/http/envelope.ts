export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface DataEnvelope<T> {
  data: T;
}

export interface ListEnvelope<T> {
  data: T[];
  meta: ListMeta;
}

export function ok<T>(data: T): DataEnvelope<T> {
  return { data };
}

export function okList<T>(data: T[], meta: ListMeta): ListEnvelope<T> {
  return { data, meta };
}
