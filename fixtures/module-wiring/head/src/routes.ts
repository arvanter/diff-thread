import { router } from './router';
import { countUsers, listUsers } from './users';

router.get('/users', (request, response) => {
  response.send({ users: listUsers(request.query), total: countUsers() });
});
