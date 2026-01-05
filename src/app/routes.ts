// Routes configuration for future multi-page support
export interface Route {
  path: string;
  name: string;
  component: string;
}

export const routes: Route[] = [
  {
    path: '/',
    name: 'BIM Viewer',
    component: 'App',
  },
];

export default routes;
