import { Helmet } from 'react-helmet-async';
import { Link } from 'react-router-dom';
import CourseSearch from '../components/CourseSearch';

const NotFound = () => (
    <div className="mx-auto max-w-xl space-y-6 py-16 text-center">
        <Helmet>
            <title>Page not found | SAU Question Bank</title>
            <meta name="robots" content="noindex" />
        </Helmet>
        <h1 className="text-3xl font-semibold text-text-primary">Page not found</h1>
        <p className="text-text-muted">This link does not lead anywhere. Search for a course instead.</p>
        <CourseSearch />
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold text-brand-primary underline focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2">Go to home</Link>
    </div>
);

export default NotFound;
