const SYMBOL = /^[A-Z][A-Z0-9./]{0,8}$/
const LIST_NAME = /^[\w\s-]{1,64}$/

export function parseSymbols(value: string): string[] | null {
  const symbols = [...new Set(value.split(/[\s,]+/).map((part) => part.trim().toUpperCase()).filter(Boolean))]
  if (symbols.length === 0 || symbols.length > 50 || symbols.some((symbol) => !SYMBOL.test(symbol))) return null
  return symbols
}

export function parseSymbol(value: string): string | null {
  const symbol = value.trim().toUpperCase()
  return SYMBOL.test(symbol) ? symbol : null
}

export function parseListName(value: string): string | null {
  const name = value.trim()
  return LIST_NAME.test(name) ? name : null
}
