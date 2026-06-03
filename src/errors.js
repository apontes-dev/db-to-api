export class ApiError extends Error {
  constructor(message, statusCode = 500) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
  }
}

export function assertApi(condition, message, statusCode = 400) {
  if (!condition) {
    throw new ApiError(message, statusCode);
  }
}
