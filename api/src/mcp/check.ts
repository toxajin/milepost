import { callTool } from './client.js';
console.log(await callTool('review_summary'));
console.log(await callTool('list_exceptions'));
console.log(await callTool('explain_trip', 'TR-1815'));
