import { handleGoogleServicesRequest } from './_googleServices.js'

export default async function handler(req, res) {
  return handleGoogleServicesRequest(req, res, process.env)
}
