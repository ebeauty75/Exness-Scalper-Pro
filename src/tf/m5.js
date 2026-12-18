/* M5 - SETUP timeframe: candles + order-flow + the live (forming) bar built from 1m. This is what engine.analyze() reads. */
export const TF = { id: 'M5', ms: 300000, role: 'setup', binance: '5m', okx: '5m', td: '5min', cacheSec: 0 };
