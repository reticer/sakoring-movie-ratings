import { useState } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Modal } from './Modal';

describe('Modal Component', () => {
  beforeEach(() => {
    // Reset body style before each test
    document.body.style.overflow = '';
  });

  it('renders content inside React Portal in document.body', () => {
    const { baseElement } = render(
      <div id="parent-container">
        <Modal isOpen={true} onClose={vi.fn()}>
          <div>Modal inside portal</div>
        </Modal>
      </div>
    );

    // Modal portal container should be a direct child of document.body
    const portal = screen.getByTestId('modal-portal');
    expect(portal).toBeInTheDocument();
    expect(portal.parentElement).toBe(document.body);
    expect(baseElement.querySelector('#parent-container')).not.toContainElement(portal);

    // Should have proper dialog attributes
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByText('Modal inside portal')).toBeInTheDocument();
  });

  it('does not render portal content when isOpen is false', () => {
    render(
      <Modal isOpen={false} onClose={vi.fn()}>
        <div>Hidden Modal</div>
      </Modal>
    );

    expect(screen.queryByTestId('modal-portal')).not.toBeInTheDocument();
    expect(screen.queryByText('Hidden Modal')).not.toBeInTheDocument();
  });

  it('closes when clicking backdrop, but does not close when clicking inside content', () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose}>
        <button type="button">Inside Button</button>
      </Modal>
    );

    // Clicking inside the modal card should not close
    const insideButton = screen.getByText('Inside Button');
    fireEvent.click(insideButton);
    expect(handleClose).not.toHaveBeenCalled();

    const content = screen.getByTestId('modal-content');
    fireEvent.click(content);
    expect(handleClose).not.toHaveBeenCalled();

    // Clicking the backdrop should close
    const backdrop = screen.getByTestId('modal-backdrop');
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('closes when pressing the Escape key', () => {
    const handleClose = vi.fn();
    render(
      <Modal isOpen={true} onClose={handleClose}>
        <div>Escape Test Modal</div>
      </Modal>
    );

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('respects disableClose prop: ignores backdrop clicks, Esc key, and disables close button', () => {
    const handleClose = vi.fn();
    render(
      <Modal
        isOpen={true}
        onClose={handleClose}
        disableClose={true}
        title="Protected Modal"
      >
        <div>Saving data...</div>
      </Modal>
    );

    // Clicking backdrop should NOT close
    const backdrop = screen.getByTestId('modal-backdrop');
    fireEvent.click(backdrop);
    expect(handleClose).not.toHaveBeenCalled();

    // Pressing Escape should NOT close
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(handleClose).not.toHaveBeenCalled();

    // Close button should be disabled
    const closeBtn = screen.getByTestId('modal-close-button');
    expect(closeBtn).toBeDisabled();
    fireEvent.click(closeBtn);
    expect(handleClose).not.toHaveBeenCalled();
  });

  it('handles stacked modals: pressing Escape closes ONLY the topmost modal first', () => {
    const handleClose1 = vi.fn();
    const handleClose2 = vi.fn();

    const StackedComponent = () => {
      const [open2, setOpen2] = useState(true);

      return (
        <>
          <Modal isOpen={true} onClose={handleClose1} title="Modal 1">
            <div>Modal 1 content</div>
          </Modal>

          <Modal
            isOpen={open2}
            onClose={() => {
              handleClose2();
              setOpen2(false);
            }}
            title="Modal 2"
          >
            <div>Modal 2 content</div>
          </Modal>
        </>
      );
    };

    const { rerender } = render(<StackedComponent />);

    // Two modals open. Press Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    // Only Modal 2 (the top one) should have received close signal
    expect(handleClose2).toHaveBeenCalledTimes(1);
    expect(handleClose1).not.toHaveBeenCalled();

    // Re-render after state updated (Modal 2 closed)
    rerender(<StackedComponent />);

    // Press Escape again
    fireEvent.keyDown(window, { key: 'Escape' });

    // Now Modal 1 should receive close signal
    expect(handleClose1).toHaveBeenCalledTimes(1);
  });

  it('renders fullscreen mode properly', () => {
    render(
      <Modal isOpen={true} onClose={vi.fn()} fullscreen={true}>
        <div>Fullscreen Content</div>
      </Modal>
    );

    const content = screen.getByTestId('modal-content');
    expect(content.className).toContain('w-full h-full');
  });
});
