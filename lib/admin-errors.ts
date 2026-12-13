export type AdminErrorCode='VALIDATION_ERROR'|'VERSION_CONFLICT'|'SLUG_CONFLICT'|'CMS_BUSY'|'CMS_RELOAD_REQUIRED';
export type FieldErrors=Record<string,string[]>;

export class AdminRequestError extends Error {
  constructor(message:string,public status:number,public code?:AdminErrorCode,public fieldErrors:FieldErrors={}) {
    super(message);this.name='AdminRequestError';
  }
}
