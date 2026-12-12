declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    VIPTOURS_ADMIN_EMAIL?: string;
    VIPTOURS_ADMIN_PASSWORD?: string;
    VIPTOURS_ADMIN_TOTP_SECRET?: string;
    VIPTOURS_LOCAL_PREVIEW?: string;
  }
}
