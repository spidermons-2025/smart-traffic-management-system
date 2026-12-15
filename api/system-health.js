import { handleSystemHealthRequest } from './_systemHealth.js'

export default async function handler(req, res) {
  return handleSystemHealthRequest(req, res, process.env)
}
