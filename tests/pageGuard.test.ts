import { expect, test } from "bun:test"
import { createApp, effectScope } from "vue"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { usePageGuard, type GuardRouter } from "../src/composables/usePageGuard"

// onBeforeUnmount has no component here and says so; the router guard is what counts.
function useInApp<T>(setup: () => T): T {
  const warn = console.warn
  console.warn = () => {}
  try {
    return createApp({}).runWithContext(() => effectScope().run(setup)!)
  } finally {
    console.warn = warn
  }
}

function makeRouter(): Router {
  const page = { render: () => null }
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: page },
      { path: "/elsewhere", component: page },
    ],
  })
}

// vue-router's Router is a GuardRouter as it is: no adapter, no cast.
export const routerIsGuardRouter: (router: Router) => GuardRouter = (router) => router

test("a vue-router router is taken as is and a no from the guard keeps the page", async () => {
  const router = makeRouter()
  await router.push("/")
  let answer = false
  useInApp(() => usePageGuard(() => () => answer, { router }))
  await router.push("/elsewhere")
  expect(router.currentRoute.value.path).toBe("/")
  answer = true
  await router.push("/elsewhere")
  expect(router.currentRoute.value.path).toBe("/elsewhere")
})

test("nothing unsaved lets a vue-router navigation through without asking", async () => {
  const router = makeRouter()
  await router.push("/")
  useInApp(() => usePageGuard(false, { router }))
  await router.push("/elsewhere")
  expect(router.currentRoute.value.path).toBe("/elsewhere")
})
