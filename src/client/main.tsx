import { render } from '@solidjs/web'
import '~/styles/app.css'
import { Shell } from './Shell'
import { startAppOpens } from './app-opens'
import { forwardToNewHost } from './move'
import { startPwa } from './pwa'
import { playOpening } from './room/motion'
import { Router } from './router'
import { startSync } from './sync'

if (!forwardToNewHost(false)) {
  startPwa()
  startSync()
  startAppOpens()
  playOpening(location.pathname)

  render(() => <Router>{(props) => <Shell>{props.children}</Shell>}</Router>, document.getElementById('app')!)
}
