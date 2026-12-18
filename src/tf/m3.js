/* M3 - Fast TRIGGER. Binance/OKX have a native 3m bar; Twelve Data does not (build it from 1m). The cron runs every 3 minutes = one M3 decision per run. */
export const TF = { id: 'M3', ms: 180000, role: 'trigger', binance: '3m', okx: '3m', td: null, cacheSec: 0 };
