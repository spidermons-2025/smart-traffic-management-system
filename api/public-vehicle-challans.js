import { handlePublicVehicleChallansRequest } from './_publicVehicleChallans.js'

export default async function handler(req, res) {
  return handlePublicVehicleChallansRequest(req, res, process.env)
}
