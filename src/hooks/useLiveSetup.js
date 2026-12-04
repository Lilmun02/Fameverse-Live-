import { useEffect, useRef, useState } from 'react'
import { supabase } from '../services/supabase.js'
import { loadCreatorLiveDraft, saveCreatorLiveDraft } from '../services/live/creatorStudioBackend.js'

function createEmptySetup() {
  return {
    title: '',
    goal: '',
    wishlistGiftIds: [],
  }
}

export function useLiveSetup(setToast) {
  const [draft, setDraft] = useState(createEmptySetup)
  const [active, setActive] = useState(null)
  const [ownerUserId, setOwnerUserId] = useState(null)
  const hydratedUserIdRef = useRef(null)
  const saveTimerRef = useRef(null)
  const persistedRef = useRef('')
  const snapshot = (value) => JSON.stringify([value.title, value.goal, value.wishlistGiftIds])

  useEffect(() => {
    let alive = true

    const hydrate = async (userId) => {
      window.clearTimeout(saveTimerRef.current)
      if (!userId) {
        hydratedUserIdRef.current = null
        setOwnerUserId(null)
        setDraft(createEmptySetup())
        setActive(null)
        return
      }

      hydratedUserIdRef.current = null
      setOwnerUserId(userId)
      const { draft: savedDraft, error } = await loadCreatorLiveDraft(userId)
      if (!alive) return
      if (error) {
        setToast('Could not load saved Live setup')
        setDraft(createEmptySetup())
      } else {
        const loaded = savedDraft || createEmptySetup()
        persistedRef.current = snapshot(loaded)
        setDraft(loaded)
      }
      hydratedUserIdRef.current = userId
    }

    supabase.auth.getSession().then(({ data }) => {
      if (alive) hydrate(data?.session?.user?.id || null)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      hydrate(session?.user?.id || null)
    })

    return () => {
      alive = false
      window.clearTimeout(saveTimerRef.current)
      authListener?.subscription?.unsubscribe?.()
    }
  }, [setToast])

  useEffect(() => {
    if (!ownerUserId || hydratedUserIdRef.current !== ownerUserId) return undefined

    window.clearTimeout(saveTimerRef.current)
    // Never echo back what was just loaded or saved; a stale echo could overwrite a newer Settings save.
    if (snapshot(draft) === persistedRef.current) return undefined
    saveTimerRef.current = window.setTimeout(() => {
      persistedRef.current = snapshot(draft)
      saveCreatorLiveDraft({ userId: ownerUserId, ...draft }).catch(() => {})
    }, 500)

    return () => window.clearTimeout(saveTimerRef.current)
  }, [draft, ownerUserId])

  const updateField = (field, value) => {
    if (field !== 'title' && field !== 'goal') return
    setDraft((current) => ({ ...current, [field]: value }))
  }

  const toggleWishlistGift = (giftId) => {
    setDraft((current) => {
      const selected = current.wishlistGiftIds.includes(giftId)
      const nextIds = selected
        ? current.wishlistGiftIds.filter((id) => id !== giftId)
        : [...current.wishlistGiftIds, giftId]

      return {
        ...current,
        wishlistGiftIds: nextIds.slice(0, 10),
      }
    })
  }

  const beginLive = async (startLive) => {
    const title = draft.title.trim()
    if (!title) {
      setToast('Add a live title first')
      return false
    }

    const nextSetup = {
      title,
      goal: draft.goal.trim(),
      wishlistGiftIds: [...draft.wishlistGiftIds],
    }

    const { error } = await saveCreatorLiveDraft({ userId: ownerUserId, ...nextSetup })
    if (error) {
      setToast('Could not save Live setup · try again')
      return false
    }

    const started = await startLive()
    if (started) setActive(nextSetup)
    return started
  }

  // Settings saved a verified draft for this account; adopt it without another write.
  const applySaved = (userId, saved) => {
    if (!saved || userId !== ownerUserId) return
    const next = { title: saved.title, goal: saved.goal, wishlistGiftIds: [...saved.wishlistGiftIds] }
    persistedRef.current = snapshot(next)
    setDraft(next)
  }

  const reset = () => {
    setDraft(createEmptySetup())
    setActive(null)
  }

  return {
    draft,
    active,
    updateField,
    toggleWishlistGift,
    beginLive,
    applySaved,
    reset,
  }
}
