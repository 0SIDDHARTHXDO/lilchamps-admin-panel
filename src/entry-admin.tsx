import {createRoot} from 'react-dom/client'
import AdminApp from './admin/AdminApp'
import { schoolFirebase } from './shared/firebase'
schoolFirebase('school-office')
createRoot(document.getElementById('root')!).render(<AdminApp/>)
