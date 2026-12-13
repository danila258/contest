import React from 'react';
import {Breadcrumbs, Icon} from '@gravity-ui/uikit';
import {ChevronRight} from '@gravity-ui/icons';
import {HeaderBackButton} from './HeaderBackButton';
import {assessmentLabel} from './assessment';
import {subjectSelectLabel} from './semester';

export function WorkBreadcrumbs({work, subject, onOpenSubject, back}) {
    const title = work.assessmentType
        ? [assessmentLabel(work.assessmentType), work.retake && `Пересдача №${work.retakeNumber}`]
              .filter(Boolean)
              .join(' · ')
        : work.title;
    return (
        <>
            {back && <HeaderBackButton action={back} iconOnly />}
            <h1 className="visuallyHidden" id="workspace-page-title">
                {work.title}
            </h1>
            <Breadcrumbs
                className="workBreadcrumbs"
                aria-label="Путь к работе"
                separator={<Icon data={ChevronRight} size={14} />}
                onAction={(key) => {
                    if (key === 'subject') onOpenSubject();
                }}
            >
                <Breadcrumbs.Item
                    key="subject"
                    className="subjectBreadcrumb"
                    title={subjectSelectLabel(subject)}
                >
                    {subject.title}
                </Breadcrumbs.Item>
                <Breadcrumbs.Item key="work" disabled title={work.title}>
                    {title}
                </Breadcrumbs.Item>
            </Breadcrumbs>
        </>
    );
}
