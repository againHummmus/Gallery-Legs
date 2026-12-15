// /aic-images/* → https://www.artic.edu/*, the images. A painting's image never changes.
import { proxyToAic } from '../../server/aic-proxy.js';

const MONTH = 30 * 24 * 60 * 60;

export const onRequest = (context) => proxyToAic(context, 'https://www.artic.edu', '/aic-images', MONTH);
