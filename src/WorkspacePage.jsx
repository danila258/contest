import React from 'react';
import {Text} from '@gravity-ui/uikit';
import {HeaderBackButton} from './HeaderBackButton';

export function WorkspacePage({
    title,
    returnAction,
    breadcrumbs,
    headerActions,
    actions,
    wide = false,
    scrollHeader = false,
    children,
}) {
    return (
        <main
            className={[
                'workspacePage',
                wide && 'workspacePageWide',
                scrollHeader && 'workspacePageScrollHeader',
            ]
                .filter(Boolean)
                .join(' ')}
            aria-labelledby="workspace-page-title"
        >
            <header className="workspacePageHeader">
                {!breadcrumbs && returnAction && <HeaderBackButton action={returnAction} />}
                {breadcrumbs || (
                    <Text as="h1" variant="header-2" id="workspace-page-title">
                        {title}
                    </Text>
                )}
                {headerActions}
            </header>
            <div className="workspacePageBody">{children}</div>
            {actions && <footer className="workspacePageActions">{actions}</footer>}
        </main>
    );
}
