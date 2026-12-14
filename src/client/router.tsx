import { createRouter } from '@solidjs/router'
import { DaysPage } from './pages/Days'
import { DishPage } from './pages/Dish'
import { DishesPage } from './pages/Dishes'
import { EditDishPage } from './pages/EditDish'
import { JoinPage } from './pages/Join'
import { PlanPage } from './pages/Plan'
import { RecordPage } from './pages/Record'
import { SettingsPage } from './pages/Settings'
import { ShoppingPage } from './pages/Shopping'
import { TodayPage } from './pages/Today'

function NotFound() {
  return <p class="p-6 text-center text-stone-500">見つかりませんでした</p>
}

export const Router = createRouter({
  routes: [
    { path: '/', component: TodayPage },
    { path: '/join', component: JoinPage },
    { path: '/dishes', component: DishesPage },
    { path: '/dishes/:id', component: DishPage },
    { path: '/dishes/:id/edit', component: EditDishPage },
    { path: '/record', component: RecordPage },
    { path: '/plan', component: PlanPage },
    { path: '/days', component: DaysPage },
    { path: '/shopping', component: ShoppingPage },
    { path: '/settings', component: SettingsPage },
    { path: '*404', component: NotFound },
  ],
})
