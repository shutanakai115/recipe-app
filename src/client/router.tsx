import { createRouter, useNavigate } from '@solidjs/router'
import { DaysPage } from './pages/Days'
import { DishPage } from './pages/Dish'
import { DishesPage } from './pages/Dishes'
import { EditDishPage } from './pages/EditDish'
import { JoinPage } from './pages/Join'
import { RecordPage } from './pages/Record'
import { SettingsPage } from './pages/Settings'

function ToDishes() {
  useNavigate()('/dishes', { replace: true })
  return null
}

function NotFound() {
  return <p class="p-6 text-center text-stone-500">見つかりませんでした</p>
}

export const Router = createRouter({
  routes: [
    { path: '/', component: ToDishes },
    { path: '/join', component: JoinPage },
    { path: '/dishes', component: DishesPage },
    { path: '/dishes/:id', component: DishPage },
    { path: '/dishes/:id/edit', component: EditDishPage },
    { path: '/record', component: RecordPage },
    { path: '/days', component: DaysPage },
    { path: '/settings', component: SettingsPage },
    { path: '*404', component: NotFound },
  ],
})
