import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const auth = {
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
}
vi.mock('../supabase', () => ({ supabase: { auth } }))

const { signInAsTestAccount, testAccountCount, testAccounts } = await import('../testAccounts')

describe('testAccountCount', () => {
  it('is off unless VITE_TEST_ACCOUNTS names a count', () => {
    expect(testAccountCount(undefined, 'Local')).toBe(0)
    expect(testAccountCount('', 'Local')).toBe(0)
    expect(testAccountCount('no', 'Local')).toBe(0)
    expect(testAccountCount('0', 'Local')).toBe(0)
  })

  it('is always off in a production build', () => {
    expect(testAccountCount('4', undefined)).toBe(0)
    expect(testAccountCount('4', 'production')).toBe(0)
  })

  it('reads a count, caps it, and treats true as 4', () => {
    expect(testAccountCount('3', 'Local')).toBe(3)
    expect(testAccountCount('50', 'Preview')).toBe(8)
    expect(testAccountCount('true', 'Local')).toBe(4)
  })
})

describe('testAccounts', () => {
  it('gives stable names and addresses', () => {
    expect(testAccounts(2)).toEqual([
      { index: 1, name: 'Tester 1', email: 'tester1@example.com' },
      { index: 2, name: 'Tester 2', email: 'tester2@example.com' },
    ])
  })
})

describe('signInAsTestAccount', () => {
  const tester = { index: 1, name: 'Tester 1', email: 'tester1@example.com' }

  beforeEach(() => {
    vi.stubEnv('VITE_TEST_ACCOUNTS', '2')
    vi.stubEnv('VITE_ENVIRONMENT', 'Local')
    auth.signInWithPassword.mockReset()
    auth.signUp.mockReset()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('refuses without touching Supabase when the build has them off', async () => {
    vi.stubEnv('VITE_ENVIRONMENT', undefined)
    await expect(signInAsTestAccount(tester)).rejects.toThrow('not available')
    expect(auth.signInWithPassword).not.toHaveBeenCalled()
  })

  it('just signs in when the account exists', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: null })
    await signInAsTestAccount(tester)
    expect(auth.signInWithPassword).toHaveBeenCalledWith({ email: 'tester1@example.com', password: 'test-account-password' })
    expect(auth.signUp).not.toHaveBeenCalled()
  })

  it('creates the account on first use', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    auth.signUp.mockResolvedValue({ data: { session: {}, user: { identities: [{}] } }, error: null })
    await signInAsTestAccount(tester)
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'tester1@example.com',
      password: 'test-account-password',
      options: { data: { full_name: 'Tester 1' } },
    })
  })

  it('says so when the project needs email confirmation', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    auth.signUp.mockResolvedValue({ data: { session: null, user: { identities: [{}] } }, error: null })
    await expect(signInAsTestAccount(tester)).rejects.toThrow('needs email confirmation')
  })

  it('says so when the account exists with another password', async () => {
    auth.signInWithPassword.mockResolvedValue({ error: { code: 'invalid_credentials' } })
    auth.signUp.mockResolvedValue({ data: { session: null, user: null }, error: { code: 'user_already_exists' } })
    await expect(signInAsTestAccount(tester)).rejects.toThrow('different password')
  })
})
