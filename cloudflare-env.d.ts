declare namespace Cloudflare {
  interface Env {
    CRM_JOB_SECRET?: string;
    CRM_FILE_KEY?:string;
    VIPTOURS_EMAIL_TO?: string;
    VIPTOURS_EMAIL_FROM?: string;
    VIPTOURS_RESEND_KEY?: string;
    VIPTOURS_TELEGRAM_BOT?: string;
    VIPTOURS_TELEGRAM_SECRET?: string;
    VIPTOURS_TELEGRAM_MANAGER?: string;
    VIPTOURS_META_SECRET?: string;
    VIPTOURS_META_VERIFY?: string;
    VIPTOURS_META_ACCOUNT?: string;
    VIPTOURS_META_ACCESS?: string;
    VIPTOURS_META_VERSION?: string;
    VIPTOURS_PUBLIC_URL?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
    VIPTOURS_ADMIN_EMAIL?: string;
    VIPTOURS_ADMIN_PASSWORD?: string;
    VIPTOURS_ADMIN_TOTP_SECRET?: string;
    VIPTOURS_INDEXING?:string;
    VIPTOURS_LOCAL_PREVIEW?: string;
  }
}
