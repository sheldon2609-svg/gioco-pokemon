// Run only behind an administrator-managed HTTPS ingress. No public raw HTTP.
import {createRelay} from './relay.mjs';
import path from 'node:path';
const key=process.env.POKENEXUS_RELAY_KEY;
if(!/^[a-f0-9]{64}$/i.test(key||''))throw Error('Missing private POKENEXUS_RELAY_KEY (64 hex characters)');
const port=Number(process.env.PORT||18768);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const {server}=createRelay({accessKey:key,recoveryKey:process.env.POKENEXUS_RECOVERY_KEY,file:path.resolve(process.env.POKENEXUS_DATA_DIR||'data','rooms.json')});
// Default to loopback; managed container deployment may bind to its private ingress.
const host=process.env.POKENEXUS_BIND||'127.0.0.1';
if(!['127.0.0.1','0.0.0.0'].includes(host))throw Error('Invalid bind');
server.listen(port,host,()=>console.log('PokéNexus private relay ready on port '+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>process.exit(0)));
