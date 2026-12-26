// An expected failure with a short code. The page turns the code into words.
const STATUS = {
  bad_request: 400,
  empty_ad: 400,
  no_credit: 402,
  wrong_origin: 403,
  too_long: 413,
  wrong_type: 415,
  too_many: 429,
  server_error: 500,
  ai_failed: 502,
  bad_answer: 502,
  busy: 503,
  daily_limit: 503,
  too_slow: 504
};

export class Problem extends Error {
  constructor(code, retryAfterSeconds = 0) {
    super(code);
    this.code = code;
    this.status = STATUS[code];
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
