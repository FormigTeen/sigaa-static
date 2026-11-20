export const getProjectUrl = () => import.meta.env.PUBLIC_BASE_URL || "http://localhost:3000"

export const getSourceUrl = () => {
  const sourceUrl = import.meta.env.PUBLIC_SOURCE_URL

  if (!sourceUrl) {
    throw new Error("PUBLIC_SOURCE_URL is required")
  }

  return sourceUrl
}
