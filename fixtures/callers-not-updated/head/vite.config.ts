import { countStock } from './src/stock';

export default { define: { stock: countStock('all'), debug: false } };
