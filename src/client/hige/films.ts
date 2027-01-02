const FILM_URLS = import.meta.glob<string>('./films/*.mp4', { eager: true, query: '?url', import: 'default' })

const films = new Map<number, Promise<string>>()

async function fetchFilm(episode: number): Promise<string> {
  const response = await fetch(FILM_URLS[`./films/${episode}.mp4`]!)
  if (!response.ok) throw new Error(`film ${episode}: ${response.status}`)
  return URL.createObjectURL(await response.blob())
}

export function filmOf(episode: number): Promise<string> {
  const film = films.get(episode) ?? fetchFilm(episode)
  films.set(episode, film)
  return film
}

export const dropFilm = (episode: number) => films.delete(episode)
