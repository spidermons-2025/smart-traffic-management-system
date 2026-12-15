import { handleAnprHttpRequest } from './_anprProxy.js'

export const config = {
  api: {
    bodyParser: false,
  },
}

/**
 * Vercel Serverless Function proxy for Plate Recognizer Snapshot Cloud API.
 * Keeps process.env.PLATE_RECOGNIZER_API_TOKEN strictly server-side.
 */
export default async function handler(req, res) {
  return handleAnprHttpRequest(req, res, process.env.PLATE_RECOGNIZER_API_TOKEN)
}
