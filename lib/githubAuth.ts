import jwt from 'jsonwebtoken'
import { Octokit } from '@octokit/rest'

function createJWT() {
  return jwt.sign(
    {
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 600,
      iss: process.env.GITHUB_APP_ID,
    },
    process.env.GITHUB_PRIVATE_KEY!.replace(/\\n/g, '\n'),
    { algorithm: 'RS256' }
  )
}

async function getInstallationId(owner: string, repo: string) {
  const jwtToken = createJWT()

  const res = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/installation`,
    {
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        Accept: 'application/vnd.github+json',
      },
    }
  )

  if (!res.ok) {
    throw new Error(`Failed to get installation: ${await res.text()}`)
  }

  const data = await res.json()
  return data.id as number
}

export async function getInstallationToken(owner: string, repo: string) {
  const installationId = await getInstallationId(owner, repo)

  const jwtToken = createJWT()

  const res = await fetch(
    `https://api.github.com/app/installations/${installationId}/access_tokens`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${jwtToken}`,
        Accept: 'application/vnd.github+json',
      },
    }
  )

  if (!res.ok) {
    throw new Error(await res.text())
  }

  const data = await res.json()
  return data.token as string
}

export default async function createOctokit(owner: string, repo: string) {
  const token = await getInstallationToken(owner, repo)
  return new Octokit({ auth: token })
}