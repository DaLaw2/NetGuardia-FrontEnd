import { useState, useEffect, FormEvent } from 'react'
import { useRouter } from 'next/router'
import Head from 'next/head'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faShieldAlt } from '@fortawesome/free-solid-svg-icons'
import { useAuth } from '../providers/AuthProvider'
import { useTranslation } from 'react-i18next'

export default function LoginPage() {
  const { t } = useTranslation()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [lockoutSeconds, setLockoutSeconds] = useState(0)

  // Change password state
  const [showChangePassword, setShowChangePassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [changeError, setChangeError] = useState('')

  const { login, changePassword, isAuthenticated, isLoading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace('/')
    }
  }, [isAuthenticated, isLoading, router])

  // Lockout countdown
  useEffect(() => {
    if (lockoutSeconds <= 0) return
    const timer = setInterval(() => {
      setLockoutSeconds(prev => {
        if (prev <= 1) {
          setError('')
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [lockoutSeconds])

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (isSubmitting || lockoutSeconds > 0) return

    setError('')
    setIsSubmitting(true)

    const result = await login(username, password)

    if (result.success) {
      if (result.forcePasswordChange) {
        setShowChangePassword(true)
      }
      // Navigation handled by useEffect watching isAuthenticated
    } else {
      if (result.retryAfterSecs) {
        setLockoutSeconds(result.retryAfterSecs)
        setError(t('login.lockout_msg', { seconds: result.retryAfterSecs }))
      } else {
        setError(result.error || t('login.login_failed'))
      }
    }

    setIsSubmitting(false)
  }

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault()
    setChangeError('')

    if (newPassword.length < 8) {
      setChangeError(t('login.password_min'))
      return
    }

    if (newPassword !== confirmPassword) {
      setChangeError(t('login.password_mismatch'))
      return
    }

    setIsSubmitting(true)

    const result = await changePassword(password, newPassword)

    if (!result.success) {
      setChangeError(result.error || t('login.change_failed'))
    }

    setIsSubmitting(false)
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900">
        <div className="text-slate-400">{t('common.loading')}</div>
      </div>
    )
  }

  return (
    <>
      <Head>
        <title>NetGuardia</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
      </Head>

      <div className="min-h-screen flex items-center justify-center bg-slate-900 px-4">
        <div className="w-full max-w-sm">
          {/* Logo / Title */}
          <div className="text-center mb-8">
            <FontAwesomeIcon icon={faShieldAlt} className="text-slate-700 text-3xl mb-3" />
            <h1 className="text-2xl font-bold text-slate-100 tracking-tight">
              NetGuardia
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              {t('login.subtitle')}
            </p>
          </div>

          {/* Login Form */}
          <div className="bg-slate-800 rounded-md border border-slate-700 p-6">
            {showChangePassword ? (
              <>
                <h2 className="text-lg font-semibold text-slate-100 mb-1">
                  {t('login.change_password')}
                </h2>
                <p className="text-sm text-slate-400 mb-6">
                  {t('login.change_password_desc')}
                </p>

                <form onSubmit={handleChangePassword} className="space-y-4">
                  <div>
                    <label htmlFor="newPassword" className="block text-sm font-medium text-slate-300 mb-1">
                      {t('login.new_password')}
                    </label>
                    <input
                      id="newPassword"
                      type="password"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder={t('login.new_password_placeholder')}
                      required
                      minLength={8}
                      autoFocus
                    />
                  </div>

                  <div>
                    <label htmlFor="confirmPassword" className="block text-sm font-medium text-slate-300 mb-1">
                      {t('login.confirm_password')}
                    </label>
                    <input
                      id="confirmPassword"
                      type="password"
                      value={confirmPassword}
                      onChange={e => setConfirmPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder={t('login.confirm_password_placeholder')}
                      required
                      minLength={8}
                    />
                  </div>

                  {changeError && (
                    <p className="text-sm text-red-400">{changeError}</p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2 px-4 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-500/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800"
                  >
                    {isSubmitting ? t('login.processing') : t('login.change_password')}
                  </button>
                </form>
              </>
            ) : (
              <>
                <h2 className="text-lg font-semibold text-slate-100 mb-6">
                  {t('login.sign_in')}
                </h2>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label htmlFor="username" className="block text-sm font-medium text-slate-300 mb-1">
                      {t('login.username')}
                    </label>
                    <input
                      id="username"
                      type="text"
                      value={username}
                      onChange={e => setUsername(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder={t('login.username_placeholder')}
                      required
                      autoFocus
                      autoComplete="username"
                    />
                  </div>

                  <div>
                    <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-1">
                      {t('login.password')}
                    </label>
                    <input
                      id="password"
                      type="password"
                      value={password}
                      onChange={e => setPassword(e.target.value)}
                      className="w-full px-3 py-2 bg-slate-700 border border-slate-600 rounded text-slate-100 text-sm placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                      placeholder={t('login.password_placeholder')}
                      required
                      autoComplete="current-password"
                    />
                  </div>

                  {error && (
                    <p className="text-sm text-red-400">
                      {error}
                      {lockoutSeconds > 0 && (
                        <span className="block mt-1 text-slate-400">
                          {t('login.retry_in', { seconds: lockoutSeconds })}
                        </span>
                      )}
                    </p>
                  )}

                  <button
                    type="submit"
                    disabled={isSubmitting || lockoutSeconds > 0}
                    className="w-full py-2 px-4 bg-blue-500 hover:bg-blue-600 disabled:bg-blue-500/50 disabled:cursor-not-allowed text-white text-sm font-medium rounded transition-colors duration-150 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 focus:ring-offset-slate-800"
                  >
                    {isSubmitting ? t('login.submitting') : lockoutSeconds > 0 ? t('login.locked', { seconds: lockoutSeconds }) : t('login.sign_in')}
                  </button>
                </form>
              </>
            )}
          </div>

          {/* Footer */}
          <p className="text-center text-xs text-slate-500 mt-6">
            {t('login.footer')} &middot; v1.0.0
          </p>
        </div>
      </div>
    </>
  )
}
