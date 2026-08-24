export const getProjectUrl = () => import.meta.env.PUBLIC_BASE_URL || "http://localhost:3000"

export const getSourceUrl = () =>
  import.meta.env.PUBLIC_SOURCE_URL ||
  "https://gxhoudsfjpdlvthvbgwm.supabase.co/storage/v1/object/sign/Storage/ufba.json?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9hNjdjYmYyYi0zNDU3LTQ0OGItODg3ZS1hOTViYWM1ZDA1NDMiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJTdG9yYWdlL3VmYmEuanNvbiIsInNjb3BlIjoiZG93bmxvYWQiLCJpYXQiOjE3ODc1MzA5MTAsImV4cCI6MTc4ODEzNTcxMH0.jXibmNaYx2MRJSwYU8CPO2r84kXb60_qMTaLKm7vtxs"
