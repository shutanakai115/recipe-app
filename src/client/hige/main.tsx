import { render } from '@solidjs/web'
import './hige.css'
import { Television } from './Television'
import { joinGame } from './game'

render(() => <Television />, document.getElementById('app')!)
joinGame()
