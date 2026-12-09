declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    FLIGHT_MANAGER_EMAILS?: string;
    SITE_MANAGER_EMAILS?: string;
  }
}
