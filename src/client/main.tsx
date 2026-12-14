import { render } from '@solidjs/web'
import '~/styles/app.css'
import { Shell } from './Shell'
import { startPwa } from './pwa'
import { Router } from './router'
import { startSync } from './sync'

startPwa()
startSync()

render(() => <Router>{(props) => <Shell>{props.children}</Shell>}</Router>, document.getElementById('app')!)
