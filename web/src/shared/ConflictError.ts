export class ConflictError extends Error {
  constructor(
    message = 'A ficha mudou em outra janela. Reabra-a para ver a versão atual. Seu rascunho foi preservado.',
  ) {
    super(message)
    this.name = 'ConflictError'
  }
}
