// This is a local developer switch. Earned totals remain separate from free spending.
let free = false
export function setUnlimited(value: boolean) {
  free = value
}
export function unlimited() {
  return free
}
export function balance(n: number) {
  return free ? '$ ∞' : '$ ' + n.toLocaleString('en-US')
}
