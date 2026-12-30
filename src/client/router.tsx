import { createRouter } from '@solidjs/router'
import { CookPage } from './pages/Cook'
import { DishPage } from './pages/Dish'
import { DishesPage } from './pages/Dishes'
import { EditDishPage } from './pages/EditDish'
import { HomePage } from './pages/Home'
import { ImportDishesPage } from './pages/ImportDishes'
import { JoinPage } from './pages/Join'
import { NewDishPage } from './pages/NewDish'
import { DaysRedirect, PlanRedirect, RecordRedirect, ShoppingNewRedirect } from './pages/Redirects'
import { SettingsPage } from './pages/Settings'
import { ShoppingPage } from './pages/Shopping'

function NotFound() {
  return <p class="p-6 text-center text-stone-500">見つかりませんでした</p>
}

export const Router = createRouter({
  routes: [
    { path: '/', component: HomePage },
    { path: '/join', component: JoinPage },
    { path: '/dishes', component: DishesPage },
    { path: '/dishes/new', component: NewDishPage },
    { path: '/dishes/import', component: ImportDishesPage },
    { path: '/dishes/:id', component: DishPage },
    { path: '/dishes/:id/edit', component: EditDishPage },
    { path: '/shopping', component: ShoppingPage },
    { path: '/shopping/new', component: ShoppingNewRedirect },
    { path: '/settings', component: SettingsPage },
    { path: '/cook', component: CookPage },
    { path: '/record', component: RecordRedirect },
    { path: '/plan', component: PlanRedirect },
    { path: '/days', component: DaysRedirect },
    { path: '*404', component: NotFound },
  ],
})
