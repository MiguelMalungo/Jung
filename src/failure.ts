/** A request that did not succeed, with a sentence that can be shown as it is. */
export class ApiFailure extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}
