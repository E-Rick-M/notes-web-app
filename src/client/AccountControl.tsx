interface AccountControlProps {
  isPending: boolean
  name?: string
  onOpen(): void
}

export function AccountControl({ isPending, name, onOpen }: AccountControlProps) {
  return (
    <button
      className={`account-button ${name ? 'is-signed-in' : ''}`}
      type="button"
      disabled={isPending}
      onClick={onOpen}
    >
      {name ? (
        <>
          <span className="account-avatar" aria-hidden="true">
            {name.trim().charAt(0).toUpperCase() || 'N'}
          </span>
          <span className="account-name">{name}</span>
        </>
      ) : isPending ? (
        'Checking account…'
      ) : (
        'Sign in / Register'
      )}
    </button>
  )
}
