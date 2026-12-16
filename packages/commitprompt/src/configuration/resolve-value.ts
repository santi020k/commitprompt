const isConfigurationFunction = (
  value: unknown
): value is () => unknown => typeof value === 'function'

export const resolveConfiguration = async (
  value: unknown
): Promise<unknown> => {
  const awaited: unknown = await value

  if (!isConfigurationFunction(awaited)) return awaited

  const resolved: unknown = awaited()

  return await resolved
}
