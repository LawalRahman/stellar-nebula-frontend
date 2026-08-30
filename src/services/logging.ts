/* eslint-disable */
/**
 * Structured Logging Service
 *
 * Provides structured logging with multiple levels and context support.
 * Logs are formatted consistently and can be extended to support various backends.
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'

export interface LogContext {
  [key: string]: string | number | boolean | null | undefined
}

export interface LogEntry {
  timestamp: string
  level: LogLevel
  message: string
  context?: LogContext
  error?: {
    name: string
    message: string
    stack?: string
  }
}

const LOG_LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
}

/**
 * Centralized logger instance.
 * All logging should go through this singleton to ensure consistent formatting
 * and centralized control over log levels.
 */
class Logger {
  private minLevel: LogLevel = 'info'
  private isDev: boolean = import.meta.env.DEV

  constructor(minLevel?: LogLevel) {
    if (minLevel) {
      this.minLevel = minLevel
    }
  }

  setLogLevel(level: LogLevel): void {
    this.minLevel = level
  }

  private shouldLog(level: LogLevel): boolean {
    return LOG_LEVEL_ORDER[level] >= LOG_LEVEL_ORDER[this.minLevel]
  }

  private formatLogEntry(entry: LogEntry): string {
    const timestamp = entry.timestamp
    const level = entry.level.toUpperCase().padEnd(5)
    const message = entry.message

    let contextStr = ''
    if (entry.context && Object.keys(entry.context).length > 0) {
      contextStr = ` ${JSON.stringify(entry.context)}`
    }

    let errorStr = ''
    if (entry.error) {
      errorStr = `\n  Error: ${entry.error.name}: ${entry.error.message}`
      if (entry.error.stack) {
        errorStr += `\n  Stack: ${entry.error.stack}`
      }
    }

    return `[${timestamp}] ${level} ${message}${contextStr}${errorStr}`
  }

  private createLogEntry(
    level: LogLevel,
    message: string,
    context?: LogContext,
    error?: Error
  ): LogEntry {
    const sanitizeContext = (ctx?: LogContext): LogContext | undefined => {
      if (!ctx) return undefined
      const sanitized: LogContext = {}
      const keyPattern = /secret|private|mnemonic|token|password|passphrase|seed|privateKey|wallet|account|address/i
      for (const k of Object.keys(ctx)) {
        const v = ctx[k]
        if (typeof v === 'string' && keyPattern.test(k)) {
          // Mask wallet/account-like values (keep first/last 4 chars)
          const str = v as string
          if (str.length > 8) {
            sanitized[k] = `${str.slice(0, 4)}...${str.slice(-4)}`
          } else {
            sanitized[k] = '****'
          }
        } else if (typeof v === 'string' && /S[A-Z0-9]{55,}|G[A-Z0-9]{55,}/i.test(v)) {
          // Stellar secret/public key pattern: mask partially
          sanitized[k] = `${(v as string).slice(0, 4)}...${(v as string).slice(-4)}`
        } else {
          sanitized[k] = v
        }
      }
      return sanitized
    }

    const sanitizeError = (err?: Error) => {
      if (!err) return undefined
      const name = err.name
      let message = err.message
      // redact long-looking secrets in error messages
      message = message.replace(/S[A-Z0-9]{55,}|G[A-Z0-9]{55,}/gi, (m) => `${m.slice(0, 4)}...${m.slice(-4)}`)
      return {
        name,
        message,
        stack: this.isDev ? err.stack : undefined,
      }
    }

    return {
      timestamp: new Date().toISOString(),
      level,
      message,
      context: sanitizeContext(context),
      error: sanitizeError(error),
    }
  }

  private outputLog(entry: LogEntry): void {
    const formatted = this.formatLogEntry(entry)

    // Use appropriate console method based on level
    switch (entry.level) {
      case 'error':
        console.error(formatted)
        break
      case 'warn':
        console.warn(formatted)
        break
      case 'info':
        console.info(formatted)
        break
      case 'debug':
        console.debug(formatted)
        break
    }
  }

  debug(message: string, context?: LogContext): void {
    if (!this.shouldLog('debug')) return
    const entry = this.createLogEntry('debug', message, context)
    this.outputLog(entry)
  }

  info(message: string, context?: LogContext): void {
    if (!this.shouldLog('info')) return
    const entry = this.createLogEntry('info', message, context)
    this.outputLog(entry)
  }

  warn(message: string, context?: LogContext, error?: Error): void {
    if (!this.shouldLog('warn')) return
    const entry = this.createLogEntry('warn', message, context, error)
    this.outputLog(entry)
  }

  error(message: string, error: Error, context?: LogContext): void {
    if (!this.shouldLog('error')) return
    const entry = this.createLogEntry('error', message, context, error)
    this.outputLog(entry)
  }
}

// Export singleton instance
export const logger = new Logger()

/**
 * Create a scoped logger with a specific namespace/component name.
 * This helps organize logs by area of the application.
 */
export function createScopedLogger(namespace: string) {
  return {
    debug: (message: string, context?: LogContext) =>
      logger.debug(`[${namespace}] ${message}`, context),
    info: (message: string, context?: LogContext) =>
      logger.info(`[${namespace}] ${message}`, context),
    warn: (message: string, context?: LogContext, error?: Error) =>
      logger.warn(`[${namespace}] ${message}`, context, error),
    error: (message: string, error: Error, context?: LogContext) =>
      logger.error(`[${namespace}] ${message}`, error, context),
  }
}
