import { Router } from 'express';
import * as controller from '../controllers/favouriteController.js';
import { authenticate } from '../middleware/authenticate.js';
import { validate } from '../middleware/validate.js';
import { animalIdParam } from '../validators/animals.js';

const router = Router();

router.use(authenticate); // every favourites endpoint requires a signed-in user
router.get('/', controller.list);
router.post('/:animalId', validate({ params: animalIdParam }), controller.add);
router.delete('/:animalId', validate({ params: animalIdParam }), controller.remove);

export default router;
