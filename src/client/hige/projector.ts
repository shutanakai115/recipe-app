import { createEffect, createSignal, onSettled } from 'solid-js'
import { dropFilm, filmOf } from './films'

type Reel = 'loading' | 'ready' | 'failed'

type Show = {
  episode: () => number | null
  rolling: () => boolean
  fast: () => boolean
  onFrame: (at: number) => void
}

export function createProjector(show: Show) {
  let video!: HTMLVideoElement
  let latestPlay = 0
  const [attempt, setAttempt] = createSignal(0)
  const [reel, setReel] = createSignal<Reel>((): Reel => {
    show.episode()
    attempt()
    return 'loading'
  })
  const [hushed, setHushed] = createSignal(false)

  const start = () => {
    const play = ++latestPlay
    video.play().catch((reason: DOMException) => {
      if (play !== latestPlay || reason.name !== 'NotAllowedError') return
      setHushed(true)
      if (video.muted) return
      video.muted = true
      start()
    })
  }

  const stop = () => {
    latestPlay++
    video.pause()
  }

  const fail = (episode: number) => {
    dropFilm(episode)
    setReel('failed')
  }

  const unload = () => {
    video.removeAttribute('src')
    video.load()
  }

  const follow = () => {
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) show.onFrame(video.currentTime)
  }

  const soundOn = () => {
    if (!hushed()) return
    setHushed(false)
    video.muted = false
    if (show.rolling()) start()
  }

  createEffect(
    () => ({ episode: show.episode(), attempt: attempt() }),
    ({ episode }) => {
      unload()
      if (episode === null) return
      let tuned = true
      filmOf(episode).then(
        (url) => {
          if (!tuned) return
          video.src = url
          if (show.rolling()) start()
        },
        () => {
          if (tuned) fail(episode)
        },
      )
      return () => {
        tuned = false
      }
    },
  )

  createEffect(show.rolling, (rolling) => {
    if (rolling) start()
    else stop()
  })

  createEffect(show.fast, (fast) => {
    video.playbackRate = fast ? 2 : 1
  })

  onSettled(() => {
    let watching = true
    const nextFrame = (seen: () => void) =>
      'requestVideoFrameCallback' in video ? video.requestVideoFrameCallback(seen) : requestAnimationFrame(seen)
    const watch = () => {
      if (!watching) return
      follow()
      nextFrame(watch)
    }
    nextFrame(watch)
    return () => {
      watching = false
    }
  })

  return {
    reel,
    hushed,
    screen: (el: HTMLVideoElement) => {
      video = el
    },
    onLoadedData: () => {
      setReel('ready')
      follow()
    },
    onTimeUpdate: follow,
    onError: () => {
      const episode = show.episode()
      if (video.error && episode !== null) fail(episode)
    },
    seek: (at: number) => {
      video.currentTime = at
    },
    soundOn,
    retry: () => {
      soundOn()
      setAttempt((count) => count + 1)
    },
  }
}
