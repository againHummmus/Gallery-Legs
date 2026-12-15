// /aic-api/* → https://api.artic.edu/*, the list of works.
import { proxyToAic } from '../../server/aic-proxy.js';

const HOUR = 60 * 60;

export const onRequest = (context) => proxyToAic(context, 'https://api.artic.edu', '/aic-api', HOUR);
