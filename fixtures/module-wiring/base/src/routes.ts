import { router } from './router';
import { listUsers } from './users';

router.get('/users', (request, response) => {
  response.send(listUsers(request.query));
});
