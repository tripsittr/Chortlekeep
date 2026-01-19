let logger = null;
export function setLogger(fn) { logger = fn; }
export function logMsg(msg) { if (logger) logger(msg); }
