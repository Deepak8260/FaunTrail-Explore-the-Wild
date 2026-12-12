import { Router } from 'express';
import * as controller from '../controllers/wildlifeController.js';
import { validate } from '../middleware/validate.js';
import { listAnimalsQuery, slugParam } from '../validators/animals.js';
import { idParam } from '../validators/common.js';

const router = Router();

router.get('/categories', controller.listCategories);
router.get('/animals', validate({ query: listAnimalsQuery }), controller.listAnimals);
router.get('/animals/slug/:slug', validate({ params: slugParam }), controller.getAnimalBySlug);
router.get('/animals/:id', validate({ params: idParam }), controller.getAnimalById);

export default router;
